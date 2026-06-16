// 자는 강아지 빈 상태 (React)
// 필요: dog-body.png, dog-tail.png, sleeping-dog.css (키프레임)
// 사용: 보유종목 0개일 때 <SleepingDog /> 렌더
import dogBody from '../assets/dog-body.png'
import dogTail from '../assets/dog-tail.png'

export function SleepingDog() {
  return (
    <div style={{position:'relative',width:344,height:300,display:'flex',alignItems:'flex-end',justifyContent:'center'}}>
      <div style={{position:'absolute',bottom:20,width:236,height:24,borderRadius:'50%',background:'rgba(0,0,0,0.42)',filter:'blur(8px)',animation:'sp-shadow 4s ease-in-out infinite'}} />
      <div style={{position:'relative',width:312,height:282,animation:'sp-breathe 4s ease-in-out infinite',transformOrigin:'50% 86%'}}>
        <img src={dogBody} alt="" style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'contain'}} />
        <img src={dogTail} alt="" style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'contain',transformOrigin:'78.8% 66.5%',animation:'sp-tail 2.6s ease-in-out infinite'}} />
        <div style={{position:'absolute',top:6,left:'25%',display:'flex',flexDirection:'column',alignItems:'flex-start',pointerEvents:'none'}}>
          <span style={{fontWeight:800,color:'#5f8f8f',fontSize:15,animation:'sp-zzz 3s ease-in-out infinite'}}>z</span>
          <span style={{fontWeight:800,color:'#5f8f8f',fontSize:21,marginLeft:11,animation:'sp-zzz 3s ease-in-out infinite',animationDelay:'1s'}}>z</span>
          <span style={{fontWeight:800,color:'#5f8f8f',fontSize:28,marginLeft:25,animation:'sp-zzz 3s ease-in-out infinite',animationDelay:'2s'}}>Z</span>
        </div>
      </div>
    </div>
  );
}
